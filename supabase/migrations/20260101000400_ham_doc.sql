-- =====================================================================
-- SỔ GỌN - 4/5: Các hàm ĐỌC. Mọi số dư đều cộng từ chứng từ tại thời điểm xem.
-- Trả về jsonb một lần nên không bị giới hạn số dòng của API.
-- =====================================================================

create or replace function public.get_voucher(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return app.voucher_json(p_id);
end $$;

create or replace function public.get_invoice(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return app.invoice_json(p_id);
end $$;

-- ---------------------------------------------------------------------
-- SỔ QUỸ / SỔ TIỀN GỬI: số dư lũy kế từng dòng
-- Gồm cả phiếu thu chi lẫn hóa đơn thanh toán ngay.
-- ---------------------------------------------------------------------
create or replace function public.cash_book(p_channel text, p_from date, p_to date, p_account text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_prefix text := case p_channel when 'cash' then '111' when 'bank' then '112' end; v_open numeric; v_kq jsonb;
begin
  perform app.assert_member();
  if v_prefix is null then raise exception 'Loại sổ không hợp lệ.'; end if;

  select coalesce((select sum(debit - credit) from public.opening_balances
                    where account_code like v_prefix || '%' and (p_account is null or account_code = p_account)), 0)
       + coalesce((select sum(debit - credit) from public.journal_lines
                    where account_code like v_prefix || '%' and (p_account is null or account_code = p_account)
                      and posting_date < p_from), 0)
    into v_open;

  with ps as (
    select j.voucher_id, j.invoice_id, sum(j.debit) as thu, sum(j.credit) as chi
      from public.journal_lines j
     where j.account_code like v_prefix || '%' and (p_account is null or j.account_code = p_account)
       and j.posting_date between p_from and p_to
     group by 1, 2
  ), dong as (
    select case when ps.voucher_id is not null then 'voucher' else 'invoice' end as kind,
           coalesce(v.id, i.id) as id,
           coalesce(v.doc_type, case i.kind when 'sale' then 'BH' else 'MH' end) as doc_type,
           coalesce(v.doc_no, i.doc_no) as doc_no,
           coalesce(v.posting_date, i.posting_date) as posting_date,
           coalesce(v.doc_date, i.invoice_date) as doc_date,
           coalesce(v.description, i.description) as description,
           coalesce(v.reason, case i.kind when 'sale' then 'sale_paid' else 'purchase_paid' end) as reason,
           coalesce(v.partner_id, i.partner_id) as partner_id,
           coalesce(nullif(v.partner_name, ''), nullif(v.person_name, ''), i.partner_name, '') as partner_name,
           coalesce(v.person_name, '') as person_name,
           (select string_agg(distinct k.account_code, ', ' order by k.account_code) from public.journal_lines k
             where (k.voucher_id = ps.voucher_id or k.invoice_id = ps.invoice_id)
               and k.account_code not like v_prefix || '%') as contra,
           ps.thu as amount_in, ps.chi as amount_out,
           coalesce(v.created_at, i.created_at) as created_at
      from ps
      left join public.vouchers v on v.id = ps.voucher_id
      left join public.invoices i on i.id = ps.invoice_id
  ), so as (
    select d.*, v_open + sum(amount_in - amount_out) over (order by posting_date, created_at, doc_no
                                                           rows between unbounded preceding and current row) as balance,
           row_number() over (order by posting_date, created_at, doc_no) as stt
      from dong d
  )
  select jsonb_build_object(
           'opening', v_open,
           'total_in', coalesce(sum(amount_in), 0),
           'total_out', coalesce(sum(amount_out), 0),
           'closing', v_open + coalesce(sum(amount_in - amount_out), 0),
           'first_negative', (select jsonb_build_object('posting_date', posting_date, 'doc_no', doc_no, 'balance', balance)
                                from so where balance < 0 order by stt limit 1),
           'rows', coalesce(jsonb_agg(to_jsonb(so) - 'created_at' order by stt), '[]'))
    into v_kq from so;
  return v_kq;
end $$;

-- ---------------------------------------------------------------------
-- DANH SÁCH HÓA ĐƠN
-- ---------------------------------------------------------------------
create or replace function public.invoice_list(p_kind text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.posting_date, x.created_at), '[]') from (
      select i.id, i.doc_no, i.posting_date, i.invoice_date, i.partner_id, p.code as partner_code, i.partner_name, i.tax_code,
             i.series, i.invoice_no, i.description, i.due_date, i.payment_method, i.subtotal, i.vat_total, i.total, i.created_at,
             case when i.payment_method <> 'credit' then i.total else coalesce(a.da_tra, 0) end as paid,
             case when i.payment_method <> 'credit' then 0 else i.total - coalesce(a.da_tra, 0) end as remaining
        from public.invoices i
        left join public.partners p on p.id = i.partner_id
        left join (select target_invoice_id, sum(amount) as da_tra from public.allocations group by 1) a on a.target_invoice_id = i.id
       where i.kind = p_kind and i.posting_date between p_from and p_to
    ) x);
end $$;

-- Hóa đơn trùng: mua vào so MST người bán + ký hiệu + số; bán ra thì người bán luôn là công ty mình nên chỉ cần ký hiệu + số
create or replace function public.find_duplicate_invoice(
  p_kind text, p_tax_code text, p_series text, p_invoice_no text, p_exclude uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  if btrim(coalesce(p_invoice_no, '')) = '' then return null; end if;
  return (
    select jsonb_build_object('id', id, 'doc_no', doc_no, 'invoice_date', invoice_date, 'partner_name', partner_name, 'total', total)
      from public.invoices
     where kind = p_kind and id is distinct from p_exclude
       and ltrim(upper(btrim(invoice_no)), '0') = ltrim(upper(btrim(p_invoice_no)), '0')
       and upper(replace(series, ' ', '')) = upper(replace(coalesce(p_series, ''), ' ', ''))
       and (p_kind = 'sale' or upper(replace(tax_code, ' ', '')) = upper(replace(coalesce(p_tax_code, ''), ' ', '')))
     order by created_at desc limit 1);
end $$;

-- Gợi ý % thuế: các mức đã dùng, mới nhất trước. Không có mức nào viết sẵn trong chương trình.
create or replace function public.recent_vat(p_kind text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('vat_exempt', vat_exempt, 'vat_rate', vat_rate) order by moi_nhat desc), '[]')
      from (select l.vat_exempt, l.vat_rate, max(i.created_at) as moi_nhat
              from public.invoice_lines l join public.invoices i on i.id = l.invoice_id
             where i.kind = p_kind group by 1, 2 order by 3 desc limit 6) x);
end $$;

-- ---------------------------------------------------------------------
-- CÁC KHOẢN CÒN NỢ của một đối tượng (dùng cho phiếu thu/trả theo hóa đơn)
-- p_voucher: phiếu đang sửa, phần đã trả của chính phiếu này được trả về riêng ở "current"
-- ---------------------------------------------------------------------
create or replace function public.open_items(p_side text, p_partner uuid, p_voucher uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return jsonb_build_object(
    'items', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.due_date nulls last, x.doc_date, x.doc_no), '[]') from (
        select k.item_type, k.item_id, k.doc_no, k.series, k.invoice_no, k.doc_date, k.due_date, k.description,
               k.amount as total, coalesce(t.khac, 0) as paid, k.amount - coalesce(t.khac, 0) as remaining, coalesce(t.nay, 0) as current
          from app.debt_items k
          left join lateral (
            select sum(a.amount) filter (where a.source_id is distinct from p_voucher) as khac,
                   sum(a.amount) filter (where a.source_id = p_voucher) as nay
              from app.alloc_items a where a.target_type = k.item_type and a.target_id = k.item_id) t on true
         where k.side = p_side and k.partner_id = p_partner and k.item_id is distinct from p_voucher
      ) x where x.remaining > 0),
    'advance', (
      select coalesce(sum(k.amount - coalesce((select sum(a.amount) from app.alloc_items a
                                                where a.source_type = k.item_type and a.source_id = k.item_id and a.side = k.side), 0)), 0)
        from app.pay_items k
       where k.side = p_side and k.partner_id = p_partner and k.item_id is distinct from p_voucher));
end $$;

-- ---------------------------------------------------------------------
-- CÔNG NỢ THEO ĐỐI TƯỢNG
-- Đầu kỳ / tăng / đã thanh toán / cuối kỳ: cộng từ bút toán 131 hoặc 331
-- Quá hạn và tuổi nợ: tính theo từng hóa đơn tại ngày p_to (không vượt quá hôm nay)
-- ---------------------------------------------------------------------
create or replace function app.debt_remaining(p_side text, p_as_of date, p_partner uuid default null)
returns table (partner_id uuid, item_type text, item_id uuid, doc_no text, series text, invoice_no text, posting_date date,
               doc_date date, due_date date, description text, total numeric, paid numeric, remaining numeric, overdue_days integer, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select k.partner_id, k.item_type, k.item_id, k.doc_no, k.series, k.invoice_no, k.posting_date, k.doc_date, k.due_date, k.description,
         k.amount, coalesce(a.da_tra, 0), k.amount - coalesce(a.da_tra, 0),
         greatest(least(p_as_of, app.today()) - k.due_date, 0), k.created_at
    from app.debt_items k
    left join (select target_type, target_id, sum(amount) as da_tra from app.alloc_items
                where side = p_side and effective_date <= p_as_of group by 1, 2) a
      on a.target_type = k.item_type and a.target_id = k.item_id
   where k.side = p_side and k.posting_date <= p_as_of and (p_partner is null or k.partner_id = p_partner)
$$;

create or replace function app.advance_remaining(p_side text, p_as_of date, p_partner uuid default null)
returns table (partner_id uuid, item_type text, item_id uuid, doc_no text, posting_date date, description text,
               total numeric, used numeric, remaining numeric, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select k.partner_id, k.item_type, k.item_id, k.doc_no, k.posting_date, k.description,
         k.amount, coalesce(a.da_dung, 0), k.amount - coalesce(a.da_dung, 0), k.created_at
    from app.pay_items k
    left join (select source_type, source_id, sum(amount) as da_dung from app.alloc_items
                where side = p_side and effective_date <= p_as_of group by 1, 2) a
      on a.source_type = k.item_type and a.source_id = k.item_id
   where k.side = p_side and k.posting_date <= p_as_of and (p_partner is null or k.partner_id = p_partner)
$$;

create or replace function public.debt_summary(p_side text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_prefix text := case p_side when 'receivable' then '131' when 'payable' then '331' end;
        v_dau int := case p_side when 'receivable' then 1 else -1 end;
begin
  perform app.assert_member();
  if v_prefix is null then raise exception 'Loại công nợ không hợp lệ.'; end if;
  return (
    with dk as (
      select partner_id, sum(debit - credit) * v_dau as so from public.opening_balances where account_code like v_prefix || '%' group by 1
    ), ps as (
      select partner_id,
             coalesce(sum(debit - credit) filter (where posting_date < p_from), 0) * v_dau as truoc,
             coalesce(sum(case when v_dau = 1 then debit else credit end) filter (where posting_date >= p_from), 0) as tang,
             coalesce(sum(case when v_dau = 1 then credit else debit end) filter (where posting_date >= p_from), 0) as giam
        from public.journal_lines where account_code like v_prefix || '%' and posting_date <= p_to group by 1
    ), tuoi as (
      select partner_id,
             sum(remaining) as con_no,
             coalesce(sum(remaining) filter (where overdue_days > 0), 0) as qua_han,
             coalesce(sum(remaining) filter (where coalesce(overdue_days, 0) = 0), 0) as chua_den_han,
             coalesce(sum(remaining) filter (where overdue_days between 1 and 30), 0) as t30,
             coalesce(sum(remaining) filter (where overdue_days between 31 and 60), 0) as t60,
             coalesce(sum(remaining) filter (where overdue_days between 61 and 90), 0) as t90,
             coalesce(sum(remaining) filter (where overdue_days > 90), 0) as t91
        from app.debt_remaining(p_side, p_to) group by 1
    ), ung as (
      select partner_id, sum(remaining) as con from app.advance_remaining(p_side, p_to) group by 1
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'partner_id', p.id, 'code', p.code, 'name', p.name, 'tax_code', p.tax_code, 'phone', p.phone,
             'opening', coalesce(dk.so, 0) + coalesce(ps.truoc, 0),
             'increase', coalesce(ps.tang, 0), 'paid', coalesce(ps.giam, 0),
             'closing', coalesce(dk.so, 0) + coalesce(ps.truoc, 0) + coalesce(ps.tang, 0) - coalesce(ps.giam, 0),
             'overdue', coalesce(tuoi.qua_han, 0), 'outstanding', coalesce(tuoi.con_no, 0), 'advance', coalesce(ung.con, 0),
             'not_due', coalesce(tuoi.chua_den_han, 0), 'd1_30', coalesce(tuoi.t30, 0), 'd31_60', coalesce(tuoi.t60, 0),
             'd61_90', coalesce(tuoi.t90, 0), 'd90', coalesce(tuoi.t91, 0)) order by p.code), '[]')
      from public.partners p
      left join dk on dk.partner_id = p.id
      left join ps on ps.partner_id = p.id
      left join tuoi on tuoi.partner_id = p.id
      left join ung on ung.partner_id = p.id
     where dk.partner_id is not null or ps.partner_id is not null);
end $$;

-- Chi tiết công nợ một đối tượng: từng hóa đơn, lịch sử thanh toán, ứng trước, sổ chi tiết
create or replace function public.debt_detail(p_side text, p_partner uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_prefix text := case p_side when 'receivable' then '131' else '331' end;
        v_dau int := case p_side when 'receivable' then 1 else -1 end;
        v_open numeric;
begin
  perform app.assert_member();
  select coalesce((select sum(debit - credit) from public.opening_balances
                    where partner_id = p_partner and account_code like v_prefix || '%'), 0) * v_dau
       + coalesce((select sum(debit - credit) from public.journal_lines
                    where partner_id = p_partner and account_code like v_prefix || '%' and posting_date < p_from), 0) * v_dau
    into v_open;
  return jsonb_build_object(
    'partner', (select to_jsonb(x) from public.partners x where id = p_partner),
    'opening', v_open,
    'items', (select coalesce(jsonb_agg(to_jsonb(d) - 'created_at' order by d.doc_date, d.created_at), '[]')
                from app.debt_remaining(p_side, p_to, p_partner) d),
    'advances', (select coalesce(jsonb_agg(to_jsonb(d) - 'created_at' order by d.posting_date, d.created_at), '[]')
                   from app.advance_remaining(p_side, p_to, p_partner) d where d.remaining > 0),
    'payments', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'item_type', k.item_type, 'item_id', k.item_id, 'doc_no', k.doc_no, 'doc_type', k.doc_type, 'reason', k.reason,
               'posting_date', k.posting_date, 'description', k.description, 'amount', k.amount,
               'allocations', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'target_type', a.target_type, 'target_id', a.target_id,
                                        'doc_no', t.doc_no, 'invoice_no', t.invoice_no, 'amount', a.amount) order by t.doc_date, t.doc_no), '[]')
                                 from app.alloc_items a
                                 left join app.debt_items t on t.item_type = a.target_type and t.item_id = a.target_id
                                where a.source_type = k.item_type and a.source_id = k.item_id and a.side = p_side))
             order by k.posting_date desc, k.created_at desc), '[]')
        from app.pay_items k where k.side = p_side and k.partner_id = p_partner and k.posting_date <= p_to),
    'ledger', (
      select coalesce(jsonb_agg(to_jsonb(s) - 'created_at' order by s.posting_date, s.created_at), '[]') from (
        select x.*, v_open + sum(x.increase - x.paid) over (order by x.posting_date, x.created_at, x.doc_no
                                                          rows between unbounded preceding and current row) as balance
          from (
            select case when j.voucher_id is not null then 'voucher' else 'invoice' end as kind, coalesce(v.id, i.id) as id,
                   j.posting_date, coalesce(v.doc_date, i.invoice_date) as doc_date, coalesce(v.doc_no, i.doc_no) as doc_no,
                   coalesce(i.series, '') as series, coalesce(i.invoice_no, '') as invoice_no,
                   coalesce(v.description, i.description) as description, coalesce(v.created_at, i.created_at) as created_at,
                   sum(case when v_dau = 1 then j.debit else j.credit end) as increase,
                   sum(case when v_dau = 1 then j.credit else j.debit end) as paid
              from public.journal_lines j
              left join public.vouchers v on v.id = j.voucher_id
              left join public.invoices i on i.id = j.invoice_id
             where j.partner_id = p_partner and j.account_code like v_prefix || '%' and j.posting_date between p_from and p_to
             group by j.voucher_id, j.posting_date, v.id, i.id
          ) x) s));
end $$;

-- ---------------------------------------------------------------------
-- DANH SÁCH ĐỐI TƯỢNG kèm số còn nợ hiện tại
-- ---------------------------------------------------------------------
create or replace function public.partner_list() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return (
    with cn as (
      select partner_id, sum(ph_thu) as ph_thu, sum(ph_tra) as ph_tra from (
        select partner_id, case when account_code like '131%' then debit - credit else 0 end as ph_thu,
                           case when account_code like '331%' then credit - debit else 0 end as ph_tra
          from public.journal_lines where account_code ~ '^(131|331)'
        union all
        select partner_id, case when account_code like '131%' then debit - credit else 0 end,
                           case when account_code like '331%' then credit - debit else 0 end
          from public.opening_balances where partner_id is not null) x group by 1
    )
    select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('receivable', coalesce(cn.ph_thu, 0), 'payable', coalesce(cn.ph_tra, 0))
                              order by p.code), '[]')
      from public.partners p left join cn on cn.partner_id = p.id);
end $$;

-- ---------------------------------------------------------------------
-- TỔNG QUAN
-- ---------------------------------------------------------------------
create or replace function public.dashboard(p_year integer) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_today date := app.today(); v_soon int;
begin
  perform app.assert_member();
  select due_soon_days into v_soon from public.company_settings where id = 1;
  return jsonb_build_object(
    'today', v_today,
    'due_soon_days', v_soon,
    'cash', coalesce((select sum(debit - credit) from public.opening_balances where account_code like '111%'), 0)
          + coalesce((select sum(debit - credit) from public.journal_lines where account_code like '111%'), 0),
    'bank', coalesce((select sum(debit - credit) from public.opening_balances where account_code like '112%'), 0)
          + coalesce((select sum(debit - credit) from public.journal_lines where account_code like '112%'), 0),
    'receivable', coalesce((select sum(remaining) from app.debt_remaining('receivable', 'infinity')), 0),
    'payable', coalesce((select sum(remaining) from app.debt_remaining('payable', 'infinity')), 0),
    'customer_advance', coalesce((select sum(remaining) from app.advance_remaining('receivable', 'infinity')), 0),
    'supplier_advance', coalesce((select sum(remaining) from app.advance_remaining('payable', 'infinity')), 0),
    'overdue_receivable', coalesce((select sum(remaining) from app.debt_remaining('receivable', 'infinity') where overdue_days > 0), 0),
    'overdue_payable', coalesce((select sum(remaining) from app.debt_remaining('payable', 'infinity') where overdue_days > 0), 0),
    -- Thu chi theo tháng: tính trên tổng tiền mặt + tiền gửi nên chuyển quỹ <-> ngân hàng không bị tính là thu hay chi
    'monthly', (
      select jsonb_agg(jsonb_build_object('month', m, 'in', coalesce(t.thu, 0), 'out', coalesce(t.chi, 0)) order by m)
        from generate_series(1, 12) m
        left join (
          select extract(month from posting_date)::int as thang, sum(greatest(rong, 0)) as thu, sum(greatest(-rong, 0)) as chi
            from (select posting_date, coalesce(voucher_id, invoice_id) as ct, sum(debit - credit) as rong
                    from public.journal_lines
                   where account_code ~ '^(111|112)' and posting_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
                   group by 1, 2) x
           group by 1) t on t.thang = m),
    'due_items', (
      select coalesce(jsonb_agg(to_jsonb(d) order by d.due_date, d.doc_no), '[]') from (
        select x.side, x.partner_id, p.name as partner_name, x.item_type, x.item_id, x.doc_no, x.series, x.invoice_no, x.due_date,
               x.remaining, x.due_date - v_today as days_left
          from (select 'receivable' as side, r.* from app.debt_remaining('receivable', 'infinity') r
                union all
                select 'payable', r.* from app.debt_remaining('payable', 'infinity') r) x
          join public.partners p on p.id = x.partner_id
         where x.remaining > 0 and x.due_date <= v_today + v_soon
         order by x.due_date limit 100) d));
end $$;

-- ---------------------------------------------------------------------
-- Ô TÌM KIẾM trên thanh trên cùng
-- ---------------------------------------------------------------------
create or replace function public.search_all(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q text := '%' || replace(replace(replace(app.bo_dau(btrim(p_q)), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform app.assert_member();
  if length(btrim(coalesce(p_q, ''))) < 2 then return '[]'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) - 'thu_tu' order by x.thu_tu, x.ngay desc nulls last), '[]') from (
      (select 1 as thu_tu, 'partner' as kind, id, code as doc_no, name as title, tax_code as sub, null::date as ngay, null::numeric as amount,
              case when is_customer then 'customer' else 'supplier' end as doc_type
         from public.partners where app.bo_dau(code || ' ' || name || ' ' || tax_code || ' ' || phone) like v_q order by code limit 6)
      union all
      (select 2, 'invoice', id, doc_no, partner_name, btrim(series || ' ' || invoice_no || ' ' || description), posting_date, total,
              case kind when 'sale' then 'BH' else 'MH' end
         from public.invoices where app.bo_dau(doc_no || ' ' || invoice_no || ' ' || series || ' ' || partner_name || ' ' || tax_code || ' ' || description) like v_q
        order by posting_date desc, created_at desc limit 8)
      union all
      (select 3, 'voucher', id, doc_no, coalesce(nullif(partner_name, ''), person_name), description, posting_date, total, doc_type
         from public.vouchers where app.bo_dau(doc_no || ' ' || partner_name || ' ' || person_name || ' ' || description) like v_q
        order by posting_date desc, created_at desc limit 8)) x);
end $$;

-- ---------------------------------------------------------------------
-- KIỂM TRA SỐ LIỆU: tổng phát sinh Nợ = Có, chứng từ lệch, công nợ khớp hóa đơn
-- ---------------------------------------------------------------------
create or replace function public.check_books() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return jsonb_build_object(
    'total_debit', coalesce((select sum(debit) from public.journal_lines), 0),
    'total_credit', coalesce((select sum(credit) from public.journal_lines), 0),
    'voucher_count', (select count(*) from public.vouchers),
    'invoice_count', (select count(*) from public.invoices),
    'unbalanced', (select count(*) from (select 1 from public.journal_lines group by voucher_id, invoice_id having sum(debit) <> sum(credit)) x),
    -- Dư 131/331 theo sổ phải bằng: hóa đơn còn nợ - ứng trước chưa trừ
    'debt_mismatch', (
      select count(*) from (
        select s.side, p.id,
               coalesce((select sum(debit - credit) from public.opening_balances o where o.partner_id = p.id and o.account_code like s.tk || '%'), 0) * s.dau
             + coalesce((select sum(debit - credit) from public.journal_lines j where j.partner_id = p.id and j.account_code like s.tk || '%'), 0) * s.dau as so_cai,
               coalesce((select sum(remaining) from app.debt_remaining(s.side, 'infinity', p.id)), 0)
             - coalesce((select sum(remaining) from app.advance_remaining(s.side, 'infinity', p.id)), 0) as chi_tiet
          from public.partners p cross join (values ('receivable', '131', 1), ('payable', '331', -1)) s(side, tk, dau)
      ) x where so_cai <> chi_tiet));
end $$;
