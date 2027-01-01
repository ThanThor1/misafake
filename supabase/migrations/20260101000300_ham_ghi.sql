-- =====================================================================
-- SỔ GỌN - 3/5: Các hàm GHI dữ liệu
-- Mỗi hàm chạy trọn trong MỘT transaction: chứng từ + bút toán + đối trừ + nhật ký
-- cùng thành công hoặc cùng hủy.
-- =====================================================================

-- Xếp hàng các thao tác ghi để không bao giờ trùng số hoặc trả vượt nợ
create or replace function app.begin_write() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  perform pg_advisory_xact_lock(20260101);
end $$;

-- Bản chụp đầy đủ của chứng từ, dùng cho nhật ký và màn hình
create or replace function app.voucher_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select to_jsonb(v)
      || jsonb_build_object(
        'partner_code', (select code from public.partners where id = v.partner_id),
        'lines', coalesce((select jsonb_agg(to_jsonb(l) - 'voucher_id' order by l.line_no)
                             from public.voucher_lines l where l.voucher_id = v.id), '[]'),
        'allocations', coalesce((
            select jsonb_agg(jsonb_build_object(
                     'id', a.id, 'side', a.side, 'target_type', a.target_type, 'target_id', a.target_id,
                     'amount', a.amount, 'doc_no', k.doc_no, 'invoice_no', k.invoice_no, 'series', k.series,
                     'doc_date', k.doc_date, 'due_date', k.due_date, 'total', k.amount)
                   order by k.doc_date, k.doc_no)
              from app.alloc_items a
              left join app.debt_items k on k.item_type = a.target_type and k.item_id = a.target_id
             where a.source_id = v.id), '[]'))
    from public.vouchers v where v.id = p_id
$$;

create or replace function app.invoice_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select to_jsonb(i)
      || jsonb_build_object(
        'partner_code', (select code from public.partners where id = i.partner_id),
        'lines', coalesce((select jsonb_agg(to_jsonb(l) - 'invoice_id' order by l.line_no)
                             from public.invoice_lines l where l.invoice_id = i.id), '[]'),
        'payments', coalesce((
            select jsonb_agg(jsonb_build_object(
                     'id', a.id, 'source_type', a.source_type, 'source_id', a.source_id, 'amount', a.amount,
                     'doc_no', k.doc_no, 'posting_date', k.posting_date, 'reason', k.reason)
                   order by k.posting_date, k.doc_no)
              from app.alloc_items a
              left join app.pay_items k on k.item_type = a.source_type and k.item_id = a.source_id and k.side = a.side
             where a.target_id = i.id), '[]'),
        'paid', case when i.payment_method <> 'credit' then i.total
                else coalesce((select sum(amount) from public.allocations where target_invoice_id = i.id), 0) end)
    from public.invoices i where i.id = p_id
$$;

-- ---------------------------------------------------------------------
-- Số chứng từ kế tiếp: PT00001, PC00001, NTTK00001, UNC00001, BH00001, MH00001
-- ---------------------------------------------------------------------
create or replace function app.next_no(p_prefix text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_max numeric;
begin
  select max(substring(upper(btrim(doc_no)) from length(p_prefix) + 1)::numeric) into v_max
    from (select doc_no from public.vouchers union all select doc_no from public.invoices) d
   where upper(btrim(doc_no)) ~ ('^' || p_prefix || '[0-9]{1,15}$');
  v_max := coalesce(v_max, 0) + 1;
  return p_prefix || case when v_max < 100000 then lpad(v_max::text, 5, '0') else v_max::text end;
end $$;

create or replace function public.next_doc_no(p_type text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  if p_type not in ('PT','PC','NTTK','UNC','BH','MH') then
    raise exception 'Loại chứng từ không hợp lệ.';
  end if;
  return app.next_no(p_type);
end $$;

create or replace function public.next_partner_code(p_kind text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_prefix text := case p_kind when 'supplier' then 'NCC' else 'KH' end; v_max numeric;
begin
  perform app.assert_member();
  select max(substring(upper(btrim(code)) from length(v_prefix) + 1)::numeric) into v_max
    from public.partners where upper(btrim(code)) ~ ('^' || v_prefix || '[0-9]{1,15}$');
  v_max := coalesce(v_max, 0) + 1;
  return v_prefix || case when v_max < 100000 then lpad(v_max::text, 5, '0') else v_max::text end;
end $$;

-- Chọn số chứng từ khi lưu: nếu người dùng không tự sửa thì cấp số mới nhất
create or replace function app.pick_no(p jsonb, p_prefix text, p_id uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_no text := btrim(coalesce(p->>'doc_no', ''));
begin
  if v_no = '' or (p_id is null and coalesce((p->>'auto_no')::boolean, false)) then
    return app.next_no(p_prefix);
  end if;
  if exists (select 1 from public.vouchers where upper(btrim(doc_no)) = upper(v_no) and id is distinct from p_id)
     or exists (select 1 from public.invoices where upper(btrim(doc_no)) = upper(v_no) and id is distinct from p_id) then
    raise exception 'Số chứng từ % đã tồn tại. Hãy nhập số khác.', v_no;
  end if;
  return v_no;
end $$;

create or replace function app.assert_account(p_code text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if coalesce(p_code, '') = '' then
    raise exception 'Còn dòng chưa chọn tài khoản. Hãy bật "Hiển thị tài khoản" để kiểm tra.';
  end if;
  if not exists (select 1 from public.accounts where code = p_code) then
    raise exception 'Tài khoản % không có trong danh mục tài khoản.', p_code;
  end if;
end $$;

-- Số còn nợ của một khoản nợ
create or replace function app.remaining(p_type text, p_id uuid) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select k.amount - coalesce((select sum(a.amount) from app.alloc_items a
                               where a.target_type = k.item_type and a.target_id = k.item_id), 0)
    from app.debt_items k where k.item_type = p_type and k.item_id = p_id
$$;

-- Trừ tiền ứng trước (phiếu cũ trước) vào một khoản nợ
create or replace function app.apply_advance_to(
  p_side text, p_partner uuid, p_target_type text, p_target_id uuid, p_amount numeric
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_left numeric := p_amount; v_take numeric; v_con numeric; r record; v_no text; v_date date;
begin
  if p_amount is null or p_amount <= 0 then return; end if;
  select amount, doc_no, posting_date into v_con, v_no, v_date from app.debt_items
   where side = p_side and partner_id = p_partner and item_type = p_target_type and item_id = p_target_id;
  if v_no is null then raise exception 'Không tìm thấy khoản nợ cần đối trừ của đối tượng này.'; end if;
  v_con := app.remaining(p_target_type, p_target_id);
  if p_amount > v_con then
    raise exception 'Số đối trừ % vượt quá số còn nợ % của chứng từ %.', app.fmt(p_amount), app.fmt(v_con), v_no;
  end if;

  for r in
    select k.item_type, k.item_id, k.posting_date, k.doc_no,
           k.amount - coalesce((select sum(a.amount) from app.alloc_items a
                                 where a.source_id = k.item_id and a.source_type = k.item_type and a.side = k.side), 0) as con
      from app.pay_items k
     where k.side = p_side and k.partner_id = p_partner
     order by k.posting_date, k.created_at
  loop
    exit when v_left <= 0;
    continue when r.con <= 0;
    perform app.assert_open(greatest(r.posting_date, v_date), format('đối trừ %s với %s', r.doc_no, v_no));
    v_take := least(v_left, r.con);
    insert into public.allocations (side, partner_id, source_voucher_id, source_opening_id,
                                    target_invoice_id, target_opening_id, target_voucher_id, amount)
    values (p_side, p_partner,
            case when r.item_type = 'voucher' then r.item_id end, case when r.item_type = 'opening' then r.item_id end,
            case when p_target_type = 'invoice' then p_target_id end,
            case when p_target_type = 'opening' then p_target_id end,
            case when p_target_type = 'voucher' then p_target_id end, v_take);
    v_left := v_left - v_take;
  end loop;
  if v_left > 0 then
    raise exception 'Tiền ứng trước còn lại không đủ để đối trừ % (thiếu %).', app.fmt(p_amount), app.fmt(v_left);
  end if;
end $$;

-- Cảnh báo quỹ / tiền gửi bị âm kể từ một ngày
create or replace function app.negative_warnings(p_from date) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with kenh(prefix, ten) as (values ('111', 'Quỹ tiền mặt'), ('112', 'Tiền gửi ngân hàng')),
  ngay as (
    select k.prefix, k.ten, j.posting_date, sum(j.debit - j.credit) as ps
      from kenh k join public.journal_lines j on j.account_code like k.prefix || '%'
     group by 1, 2, 3
  ), luy_ke as (
    select n.*, coalesce((select sum(debit - credit) from public.opening_balances where account_code like n.prefix || '%'), 0)
              + sum(ps) over (partition by prefix order by posting_date) as so_du
      from ngay n
  ), dau_tien as (
    select distinct on (prefix) * from luy_ke where so_du < 0 and posting_date >= p_from order by prefix, posting_date
  )
  select coalesce(jsonb_agg(format('%s bị âm %s đồng vào ngày %s. Kiểm tra lại thứ tự và ngày các phiếu.',
                                   ten, app.fmt(-so_du), app.fmt_date(posting_date)) order by prefix), '[]')
    from dau_tien
$$;

-- ---------------------------------------------------------------------
-- LƯU PHIẾU THU / CHI
-- p = { id?, doc_type, doc_no, auto_no, posting_date, doc_date, reason, partner_id, partner_name,
--       person_name, address, description,
--       lines: [{description, debit_account, credit_account, amount}],
--       allocations: [{target_type, target_id, amount}] }   (chỉ dùng khi thu/trả theo hóa đơn)
-- Phần tiền không gắn hóa đơn nào tự động là tiền ứng trước.
-- ---------------------------------------------------------------------
create or replace function public.save_voucher(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id      uuid := nullif(p->>'id', '')::uuid;
  v_type    text := p->>'doc_type';
  v_reason  text := p->>'reason';
  v_partner uuid := nullif(p->>'partner_id', '')::uuid;
  v_posting date := nullif(p->>'posting_date', '')::date;
  v_doc     date := coalesce(nullif(p->>'doc_date', '')::date, nullif(p->>'posting_date', '')::date);
  v_no      text;
  v_before  jsonb;
  v_after   jsonb;
  v_total   numeric := 0;
  v_side    text;
  v_acc     text;
  v_con     numeric;
  v_sum     numeric := 0;
  v_n       integer := 0;
  v_ten     text;
  r         record;
begin
  perform app.begin_write();

  if v_type is null or v_type not in ('PT','PC','NTTK','UNC') then raise exception 'Loại phiếu không hợp lệ.'; end if;
  if v_posting is null then raise exception 'Chưa nhập ngày hạch toán.'; end if;
  if v_id is not null then
    v_before := app.voucher_json(v_id);
    if v_before is null then raise exception 'Chứng từ không còn tồn tại. Hãy tải lại danh sách.'; end if;
    if v_before->>'doc_type' <> v_type then raise exception 'Không đổi được loại phiếu. Hãy xóa và lập phiếu mới.'; end if;
  end if;
  if v_partner is not null then
    select name into v_ten from public.partners where id = v_partner;
    if v_ten is null then raise exception 'Đối tượng đã chọn không còn tồn tại.'; end if;
  end if;

  v_side := case when v_reason in ('collect_invoice','customer_advance') then 'receivable'
                 when v_reason in ('pay_invoice','supplier_advance') then 'payable' end;
  if v_side is not null and v_partner is null then
    raise exception '%', case v_side when 'receivable' then 'Hãy chọn khách hàng.' else 'Hãy chọn nhà cung cấp.' end;
  end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Chứng từ chưa có dòng chi tiết nào.';
  end if;

  -- Kiểm tra từng dòng
  for r in select (x.ordinality)::int as n, x.value as l from jsonb_array_elements(p->'lines') with ordinality x loop
    if coalesce(round((r.l->>'amount')::numeric), 0) <= 0 then
      raise exception 'Dòng %: số tiền phải lớn hơn 0.', r.n;
    end if;
    perform app.assert_account(r.l->>'debit_account');
    perform app.assert_account(r.l->>'credit_account');
    v_acc := case v_type when 'PT' then r.l->>'debit_account' when 'NTTK' then r.l->>'debit_account' else r.l->>'credit_account' end;
    if v_type in ('PT','PC') and v_acc not like '111%' then
      raise exception 'Dòng %: phiếu % phải có TK % là tài khoản tiền mặt (111).', r.n, v_type, case v_type when 'PT' then 'Nợ' else 'Có' end;
    end if;
    if v_type in ('NTTK','UNC') and v_acc not like '112%' then
      raise exception 'Dòng %: chứng từ % phải có TK % là tài khoản tiền gửi (112).', r.n, v_type, case v_type when 'NTTK' then 'Nợ' else 'Có' end;
    end if;
    if v_side = 'receivable' and r.l->>'credit_account' not like '131%' then
      raise exception 'Dòng %: thu tiền khách hàng phải ghi Có TK 131.', r.n;
    end if;
    if v_side = 'payable' and r.l->>'debit_account' not like '331%' then
      raise exception 'Dòng %: trả tiền nhà cung cấp phải ghi Nợ TK 331.', r.n;
    end if;
    if v_reason = 'withdraw' and not (r.l->>'debit_account' like '111%' and r.l->>'credit_account' like '112%') then
      raise exception 'Dòng %: rút tiền gửi về quỹ phải ghi Nợ 111, Có 112.', r.n;
    end if;
    if v_reason = 'deposit' and not (r.l->>'debit_account' like '112%' and r.l->>'credit_account' like '111%') then
      raise exception 'Dòng %: nộp tiền vào ngân hàng phải ghi Nợ 112, Có 111.', r.n;
    end if;
    if v_partner is null and (r.l->>'debit_account' ~ '^(131|331)' or r.l->>'credit_account' ~ '^(131|331)') then
      raise exception 'Dòng %: dùng tài khoản công nợ (131/331) thì phải chọn đối tượng.', r.n;
    end if;
    v_total := v_total + round((r.l->>'amount')::numeric);
  end loop;

  v_no := app.pick_no(p, v_type, v_id);

  if v_id is null then
    insert into public.vouchers (doc_type, doc_no, posting_date, doc_date, reason, partner_id, partner_name,
                                 person_name, address, description, total)
    values (v_type, v_no, v_posting, v_doc, v_reason, v_partner, coalesce(nullif(btrim(p->>'partner_name'), ''), v_ten, ''),
            coalesce(p->>'person_name', ''), coalesce(p->>'address', ''), coalesce(p->>'description', ''), v_total)
    returning id into v_id;
  else
    update public.vouchers set
      doc_no = v_no, posting_date = v_posting, doc_date = v_doc, reason = v_reason, partner_id = v_partner,
      partner_name = coalesce(nullif(btrim(p->>'partner_name'), ''), v_ten, ''), person_name = coalesce(p->>'person_name', ''),
      address = coalesce(p->>'address', ''), description = coalesce(p->>'description', ''), total = v_total
    where id = v_id;
    delete from public.voucher_lines where voucher_id = v_id;
    delete from public.journal_lines where voucher_id = v_id;
    -- Thu/trả theo hóa đơn: form gửi lại toàn bộ danh sách đối trừ nên thay mới hoàn toàn.
    -- Các lý do khác: giữ nguyên đối trừ cũ, bước kiểm tra cuối sẽ chặn nếu không còn hợp lệ.
    if v_reason in ('collect_invoice','pay_invoice') then
      delete from public.allocations where source_voucher_id = v_id;
    end if;
  end if;

  insert into public.voucher_lines (voucher_id, line_no, description, debit_account, credit_account, amount)
  select v_id, x.ordinality::int, coalesce(x.value->>'description', ''), x.value->>'debit_account', x.value->>'credit_account',
         round((x.value->>'amount')::numeric)
    from jsonb_array_elements(p->'lines') with ordinality x;

  insert into public.journal_lines (voucher_id, line_no, posting_date, account_code, partner_id, debit, credit, description)
  select v_id, l.line_no * 2 - 1, v_posting, l.debit_account, v_partner, l.amount, 0, coalesce(nullif(l.description, ''), p->>'description', '')
    from public.voucher_lines l where l.voucher_id = v_id
  union all
  select v_id, l.line_no * 2, v_posting, l.credit_account, v_partner, 0, l.amount, coalesce(nullif(l.description, ''), p->>'description', '')
    from public.voucher_lines l where l.voucher_id = v_id;

  -- Đối trừ vào hóa đơn
  if v_reason in ('collect_invoice','pay_invoice') then
    for r in
      select x->>'target_type' as t, (x->>'target_id')::uuid as tid, sum(round((x->>'amount')::numeric)) as amt
        from jsonb_array_elements(coalesce(nullif(p->'allocations', 'null'), '[]')) x
       where coalesce((x->>'amount')::numeric, 0) <> 0
       group by 1, 2
    loop
      if r.amt <= 0 then raise exception 'Số tiền trả cho từng hóa đơn phải lớn hơn 0.'; end if;
      select k.doc_no into v_ten from app.debt_items k
       where k.item_type = r.t and k.item_id = r.tid and k.side = v_side and k.partner_id = v_partner;
      if v_ten is null then
        raise exception 'Có hóa đơn không thuộc đối tượng đang chọn. Hãy chọn lại hóa đơn.';
      end if;
      v_con := app.remaining(r.t, r.tid);
      if r.amt > v_con then
        raise exception 'Số tiền % vượt quá số còn nợ % của chứng từ %. Phần dư hãy để thành tiền ứng trước.',
          app.fmt(r.amt), app.fmt(v_con), v_ten;
      end if;
      insert into public.allocations (side, partner_id, source_voucher_id, target_invoice_id, target_opening_id, target_voucher_id, amount)
      values (v_side, v_partner, v_id,
              case when r.t = 'invoice' then r.tid end, case when r.t = 'opening' then r.tid end,
              case when r.t = 'voucher' then r.tid end, r.amt);
      v_sum := v_sum + r.amt;
      v_n := v_n + 1;
    end loop;
    if v_n = 0 then
      raise exception 'Chưa chọn hóa đơn nào. Nếu chưa có hóa đơn, hãy chọn lý do "%".',
        case v_side when 'receivable' then 'Khách hàng ứng trước' else 'Ứng trước cho nhà cung cấp' end;
    end if;
    if v_sum > v_total then
      raise exception 'Tổng tiền phân bổ cho hóa đơn (%) lớn hơn số tiền của phiếu (%).', app.fmt(v_sum), app.fmt(v_total);
    end if;
  end if;

  perform app.check_allocations(v_id);
  v_after := app.voucher_json(v_id);
  perform app.log('vouchers', v_id::text, v_no, case when v_before is null then 'insert' else 'update' end, v_before, v_after);

  return jsonb_build_object('id', v_id, 'doc_no', v_no, 'advance', case when v_reason in ('collect_invoice','pay_invoice') then v_total - v_sum else 0 end,
                            'warnings', app.negative_warnings(v_posting));
end $$;

create or replace function public.delete_voucher(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_before jsonb;
begin
  perform app.begin_write();
  v_before := app.voucher_json(p_id);
  if v_before is null then raise exception 'Chứng từ không còn tồn tại. Hãy tải lại danh sách.'; end if;
  -- Bút toán và đối trừ tự xóa theo (on delete cascade), hóa đơn liên quan trở lại trạng thái còn nợ
  delete from public.vouchers where id = p_id;
  perform app.log('vouchers', p_id::text, v_before->>'doc_no', 'delete', v_before, null);
  return jsonb_build_object('ok', true, 'warnings', app.negative_warnings((v_before->>'posting_date')::date));
end $$;

-- ---------------------------------------------------------------------
-- LƯU HÓA ĐƠN
-- p = { id?, kind, doc_no, auto_no, posting_date, invoice_date, partner_id, partner_name, tax_code, address,
--       series, invoice_no, description, due_date, payment_method, payment_account, advance_amount,
--       lines: [{item_name, unit, quantity, unit_price, amount, vat_exempt, vat_rate, vat_amount, account_code, vat_account}] }
-- Thành tiền và tiền thuế lấy đúng số người dùng gửi lên (cho phép sửa đè).
-- ---------------------------------------------------------------------
create or replace function public.save_invoice(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id      uuid := nullif(p->>'id', '')::uuid;
  v_kind    text := p->>'kind';
  v_method  text := coalesce(p->>'payment_method', 'credit');
  v_partner uuid := nullif(p->>'partner_id', '')::uuid;
  v_posting date := nullif(p->>'posting_date', '')::date;
  v_inv     date := coalesce(nullif(p->>'invoice_date', '')::date, nullif(p->>'posting_date', '')::date);
  v_acc     text := p->>'payment_account';
  v_side    text;
  v_no      text;
  v_ten     text;
  v_before  jsonb;
  v_sub     numeric := 0;
  v_vat     numeric := 0;
  v_paid    numeric;
  r         record;
begin
  perform app.begin_write();
  if v_kind is null or v_kind not in ('sale','purchase') then raise exception 'Loại hóa đơn không hợp lệ.'; end if;
  if v_method not in ('credit','cash','bank') then raise exception 'Hình thức thanh toán không hợp lệ.'; end if;
  if v_posting is null then raise exception 'Chưa nhập ngày hạch toán.'; end if;
  v_side := case v_kind when 'sale' then 'receivable' else 'payable' end;

  if v_id is not null then
    v_before := app.invoice_json(v_id);
    if v_before is null then raise exception 'Hóa đơn không còn tồn tại. Hãy tải lại danh sách.'; end if;
    if v_before->>'kind' <> v_kind then raise exception 'Không đổi được loại hóa đơn.'; end if;
  end if;
  if v_partner is not null then
    select name into v_ten from public.partners where id = v_partner;
    if v_ten is null then raise exception 'Đối tượng đã chọn không còn tồn tại.'; end if;
  elsif v_method = 'credit' then
    raise exception '%', case v_kind when 'sale' then 'Hãy chọn khách hàng.' else 'Hãy chọn nhà cung cấp.' end;
  end if;

  if v_id is not null then
    select coalesce(sum(amount), 0) into v_paid from public.allocations where target_invoice_id = v_id;
    if v_paid > 0 and (v_method <> 'credit' or v_partner is distinct from (v_before->>'partner_id')::uuid) then
      raise exception 'Hóa đơn % đã được thanh toán % đồng nên không đổi được đối tượng hoặc hình thức thanh toán. Hãy xóa phiếu thanh toán trước.',
        v_before->>'doc_no', app.fmt(v_paid);
    end if;
  end if;

  perform app.assert_account(v_acc);
  if not ((v_method = 'cash' and v_acc like '111%') or (v_method = 'bank' and v_acc like '112%')
       or (v_method = 'credit' and v_kind = 'sale' and v_acc like '131%')
       or (v_method = 'credit' and v_kind = 'purchase' and v_acc like '331%')) then
    raise exception 'Tài khoản thanh toán % không khớp với hình thức thanh toán.', v_acc;
  end if;
  if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') = 0 then
    raise exception 'Hóa đơn chưa có dòng hàng nào.';
  end if;

  for r in select (x.ordinality)::int as n, x.value as l from jsonb_array_elements(p->'lines') with ordinality x loop
    perform app.assert_account(r.l->>'account_code');
    perform app.assert_account(r.l->>'vat_account');
    if r.l->>'account_code' ~ '^(111|112|131|331)' or r.l->>'vat_account' ~ '^(111|112|131|331)' then
      raise exception 'Dòng %: tài khoản hàng/thuế không được là tài khoản tiền hoặc công nợ.', r.n;
    end if;
    if not coalesce((r.l->>'vat_exempt')::boolean, false) then
      if r.l->>'vat_rate' is null then raise exception 'Dòng %: chưa nhập %% thuế GTGT (hoặc chọn "Không chịu thuế").', r.n; end if;
      if (r.l->>'vat_rate')::numeric not between 0 and 100 then raise exception 'Dòng %: %% thuế phải từ 0 đến 100.', r.n; end if;
    end if;
    v_sub := v_sub + round(coalesce((r.l->>'amount')::numeric, 0));
    v_vat := v_vat + case when coalesce((r.l->>'vat_exempt')::boolean, false) then 0 else round(coalesce((r.l->>'vat_amount')::numeric, 0)) end;
  end loop;
  if v_sub + v_vat <= 0 then raise exception 'Tổng tiền hóa đơn phải lớn hơn 0.'; end if;

  v_no := app.pick_no(p, case v_kind when 'sale' then 'BH' else 'MH' end, v_id);

  if v_id is null then
    insert into public.invoices (kind, doc_no, posting_date, invoice_date, partner_id, partner_name, tax_code, address, series,
                                 invoice_no, description, due_date, payment_method, payment_account, subtotal, vat_total, total)
    values (v_kind, v_no, v_posting, v_inv, v_partner, coalesce(nullif(btrim(p->>'partner_name'), ''), v_ten, ''),
            btrim(coalesce(p->>'tax_code', '')), coalesce(p->>'address', ''), btrim(coalesce(p->>'series', '')),
            btrim(coalesce(p->>'invoice_no', '')), coalesce(p->>'description', ''),
            case when v_method = 'credit' then nullif(p->>'due_date', '')::date end,
            v_method, v_acc, v_sub, v_vat, v_sub + v_vat)
    returning id into v_id;
  else
    update public.invoices set
      doc_no = v_no, posting_date = v_posting, invoice_date = v_inv, partner_id = v_partner,
      partner_name = coalesce(nullif(btrim(p->>'partner_name'), ''), v_ten, ''), tax_code = btrim(coalesce(p->>'tax_code', '')),
      address = coalesce(p->>'address', ''), series = btrim(coalesce(p->>'series', '')), invoice_no = btrim(coalesce(p->>'invoice_no', '')),
      description = coalesce(p->>'description', ''),
      due_date = case when v_method = 'credit' then nullif(p->>'due_date', '')::date end,
      payment_method = v_method, payment_account = v_acc, subtotal = v_sub, vat_total = v_vat, total = v_sub + v_vat
    where id = v_id;
    delete from public.invoice_lines where invoice_id = v_id;
    delete from public.journal_lines where invoice_id = v_id;
  end if;

  insert into public.invoice_lines (invoice_id, line_no, item_name, unit, quantity, unit_price, amount, vat_exempt, vat_rate, vat_amount, account_code, vat_account)
  select v_id, x.ordinality::int, coalesce(x.value->>'item_name', ''), coalesce(x.value->>'unit', ''),
         (x.value->>'quantity')::numeric, (x.value->>'unit_price')::numeric, round(coalesce((x.value->>'amount')::numeric, 0)),
         coalesce((x.value->>'vat_exempt')::boolean, false),
         case when coalesce((x.value->>'vat_exempt')::boolean, false) then null else (x.value->>'vat_rate')::numeric end,
         case when coalesce((x.value->>'vat_exempt')::boolean, false) then 0 else round(coalesce((x.value->>'vat_amount')::numeric, 0)) end,
         x.value->>'account_code', x.value->>'vat_account'
    from jsonb_array_elements(p->'lines') with ordinality x;

  -- Bút toán: Bán  Nợ 131|111|112 = tổng;  Có doanh thu;  Có thuế đầu ra
  --           Mua  Nợ hàng/chi phí;  Nợ thuế đầu vào;  Có 331|111|112 = tổng
  -- Dòng âm (chiết khấu, giảm giá) làm tài khoản ra số âm thì ghi sang bên ngược lại.
  insert into public.journal_lines (invoice_id, line_no, posting_date, account_code, partner_id, debit, credit, description)
  select v_id, row_number() over (order by thu_tu, tk), v_posting, tk, v_partner,
         greatest(case when v_kind = 'sale' then -tien else tien end, 0),
         greatest(case when v_kind = 'sale' then tien else -tien end, 0),
         coalesce(p->>'description', '')
    from (
      select 0 as thu_tu, v_acc as tk, -(v_sub + v_vat) as tien
      union all
      select 1, account_code, sum(amount) from public.invoice_lines where invoice_id = v_id group by account_code
      union all
      select 2, vat_account, sum(vat_amount) from public.invoice_lines where invoice_id = v_id group by vat_account
    ) b
   where tien <> 0;

  if v_method = 'credit' and coalesce((p->>'advance_amount')::numeric, 0) > 0 then
    perform app.apply_advance_to(v_side, v_partner, 'invoice', v_id, round((p->>'advance_amount')::numeric));
  end if;

  perform app.check_allocations(v_id);
  perform app.log('invoices', v_id::text, v_no, case when v_before is null then 'insert' else 'update' end, v_before, app.invoice_json(v_id));
  return jsonb_build_object('id', v_id, 'doc_no', v_no,
    'warnings', case when v_method = 'credit' then '[]'::jsonb else app.negative_warnings(v_posting) end);
end $$;

create or replace function public.delete_invoice(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_before jsonb; v_ds text;
begin
  perform app.begin_write();
  v_before := app.invoice_json(p_id);
  if v_before is null then raise exception 'Hóa đơn không còn tồn tại. Hãy tải lại danh sách.'; end if;
  select string_agg(distinct coalesce(v.doc_no, 'ứng trước đầu kỳ'), ', ') into v_ds
    from public.allocations a left join public.vouchers v on v.id = a.source_voucher_id where a.target_invoice_id = p_id;
  if v_ds is not null then
    raise exception 'Không thể xóa hóa đơn %: đã có thanh toán (%). Hãy xóa phiếu thanh toán hoặc bỏ đối trừ trước.', v_before->>'doc_no', v_ds;
  end if;
  delete from public.invoices where id = p_id;
  perform app.log('invoices', p_id::text, v_before->>'doc_no', 'delete', v_before, null);
  return jsonb_build_object('ok', true, 'warnings',
    case when v_before->>'payment_method' = 'credit' then '[]'::jsonb else app.negative_warnings((v_before->>'posting_date')::date) end);
end $$;

-- ---------------------------------------------------------------------
-- ĐỐI TRỪ TIỀN ỨNG TRƯỚC (màn Công nợ)
-- p = { side, partner_id, targets: [{target_type, target_id, amount}] }
-- ---------------------------------------------------------------------
create or replace function public.apply_advances(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_n int := 0; v_partner uuid := (p->>'partner_id')::uuid;
begin
  perform app.begin_write();
  for r in select x->>'target_type' as t, (x->>'target_id')::uuid as tid, round((x->>'amount')::numeric) as amt
             from jsonb_array_elements(coalesce(p->'targets', '[]')) x
  loop
    continue when coalesce(r.amt, 0) = 0;
    if r.amt < 0 then raise exception 'Số tiền đối trừ phải lớn hơn 0.'; end if;
    perform app.apply_advance_to(p->>'side', v_partner, r.t, r.tid, r.amt);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'Chưa nhập số tiền đối trừ cho hóa đơn nào.'; end if;
  perform app.log('allocations', v_partner::text, 'Đối trừ ứng trước - ' || (select name from public.partners where id = v_partner), 'insert', null, p);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.remove_allocation(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; v_ten text;
begin
  perform app.begin_write();
  select * into a from app.alloc_items where id = p_id;
  if a.id is null then raise exception 'Khoản đối trừ không còn tồn tại.'; end if;
  perform app.assert_open(a.effective_date, 'bỏ đối trừ');
  select name into v_ten from public.partners where id = a.partner_id;
  delete from public.allocations where id = p_id;
  perform app.log('allocations', a.partner_id::text, 'Bỏ đối trừ - ' || v_ten, 'delete', to_jsonb(a), null);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- SỐ DƯ ĐẦU KỲ
-- p = [{ account_code, partner_id, debit, credit, due_date }]  - chỉ gửi các dòng thay đổi, cả hai bên = 0 là xóa
-- ---------------------------------------------------------------------
create or replace function public.save_opening_balances(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; o public.opening_balances; v_new public.opening_balances; v_label text; v_start date;
begin
  perform app.begin_write();
  select start_date into v_start from public.company_settings where id = 1;
  perform app.assert_open(v_start, 'sửa số dư đầu kỳ');
  for r in
    select x->>'account_code' as acc, nullif(x->>'partner_id', '')::uuid as pid,
           round(coalesce((x->>'debit')::numeric, 0)) as d, round(coalesce((x->>'credit')::numeric, 0)) as c,
           nullif(x->>'due_date', '')::date as due
      from jsonb_array_elements(p) x
  loop
    perform app.assert_account(r.acc);
    if r.d < 0 or r.c < 0 or (r.d > 0 and r.c > 0) then
      raise exception 'Số dư đầu kỳ tài khoản % không hợp lệ: chỉ nhập một bên Nợ hoặc Có, không âm.', r.acc;
    end if;
    if r.acc !~ '^(111|112|131|331)' then raise exception 'Chỉ nhập số dư đầu kỳ cho tiền mặt, tiền gửi và công nợ.'; end if;
    if (r.acc ~ '^(131|331)') <> (r.pid is not null) then raise exception 'Số dư công nợ phải gắn với một đối tượng.'; end if;
    v_label := 'Số dư đầu kỳ TK ' || r.acc || coalesce(' - ' || (select name from public.partners where id = r.pid), '');

    o := null; v_new := null;
    select * into o from public.opening_balances where account_code = r.acc and partner_id is not distinct from r.pid;
    if r.d = 0 and r.c = 0 then
      if o.id is null then continue; end if;
      if exists (select 1 from public.allocations where o.id in (source_opening_id, target_opening_id)) then
        raise exception '%: đã được thanh toán hoặc đối trừ, không thể xóa.', v_label;
      end if;
      delete from public.opening_balances where id = o.id;
      perform app.log('opening_balances', o.id::text, v_label, 'delete', to_jsonb(o), null);
    elsif o.id is null then
      insert into public.opening_balances (account_code, partner_id, debit, credit, due_date)
      values (r.acc, r.pid, r.d, r.c, r.due) returning * into v_new;
      perform app.log('opening_balances', v_new.id::text, v_label, 'insert', null, to_jsonb(v_new));
    elsif (o.debit, o.credit) is distinct from (r.d, r.c) or o.due_date is distinct from r.due then
      update public.opening_balances set debit = r.d, credit = r.c, due_date = r.due, updated_at = now()
       where id = o.id returning * into v_new;
      perform app.check_allocations(o.id);
      perform app.log('opening_balances', o.id::text, v_label, 'update', to_jsonb(o), to_jsonb(v_new));
    end if;
  end loop;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Người đăng nhập đầu tiên trở thành chủ sổ. Trả về true nếu có quyền.
-- ---------------------------------------------------------------------
create or replace function public.claim_membership() returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if app.uid() is null then return false; end if;
  perform pg_advisory_xact_lock(20260102);
  if not exists (select 1 from public.app_members) then
    insert into public.app_members (user_id, email) values (app.uid(), app.user_email());
  end if;
  return app.is_member();
end $$;
