-- =====================================================================
-- SỔ GỌN - 5/5: Sao lưu / phục hồi, RLS và phân quyền
-- =====================================================================

-- ---------------------------------------------------------------------
-- Sao lưu toàn bộ dữ liệu ra một khối JSON
-- ---------------------------------------------------------------------
create or replace function app.export_backup() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'app', 'so-gon', 'version', 1, 'exported_at', now(),
    'company_name', (select company_name from public.company_settings where id = 1),
    'data', jsonb_build_object(
      'accounts',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.code), '[]') from public.accounts t),
      'company_settings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.company_settings t),
      'partners',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.code), '[]') from public.partners t),
      'opening_balances', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.opening_balances t),
      'vouchers',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.vouchers t),
      'voucher_lines',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.voucher_id, t.line_no), '[]') from public.voucher_lines t),
      'invoices',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.invoices t),
      'invoice_lines',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.invoice_id, t.line_no), '[]') from public.invoice_lines t),
      'journal_lines',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.posting_date, t.line_no), '[]') from public.journal_lines t),
      'allocations',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.allocations t),
      'audit_logs',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.at), '[]') from public.audit_logs t)))
$$;

create or replace function public.export_backup() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform app.assert_member();
  return app.export_backup();
end $$;

-- ---------------------------------------------------------------------
-- Phục hồi: thay TOÀN BỘ dữ liệu hiện tại bằng dữ liệu trong file.
-- Chạy trong một transaction: file hỏng ở bất kỳ đâu thì dữ liệu cũ giữ nguyên.
-- Nhật ký cũ được giữ lại và gộp với nhật ký trong file.
-- ---------------------------------------------------------------------
create or replace function public.import_backup(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d jsonb := p->'data'; v_truoc jsonb; v_sau jsonb; t text; r record;
begin
  perform app.begin_write();
  if p->>'app' is distinct from 'so-gon' or jsonb_typeof(d) is distinct from 'object' then
    raise exception 'File này không phải file sao lưu của Sổ Gọn.';
  end if;
  if coalesce((p->>'version')::int, 0) <> 1 then
    raise exception 'File sao lưu thuộc phiên bản khác (%), chưa hỗ trợ.', p->>'version';
  end if;
  foreach t in array array['accounts','company_settings','partners','opening_balances','vouchers','voucher_lines',
                           'invoices','invoice_lines','journal_lines','allocations','audit_logs'] loop
    if jsonb_typeof(d->t) is distinct from 'array' then raise exception 'File sao lưu thiếu phần dữ liệu "%".', t; end if;
  end loop;
  if jsonb_array_length(d->'company_settings') <> 1 or jsonb_array_length(d->'accounts') = 0 then
    raise exception 'File sao lưu bị hỏng: thiếu thiết lập công ty hoặc danh mục tài khoản.';
  end if;

  select jsonb_build_object('vouchers', (select count(*) from public.vouchers), 'invoices', (select count(*) from public.invoices),
                            'partners', (select count(*) from public.partners)) into v_truoc;
  perform set_config('app.restoring', '1', true);

  truncate public.allocations, public.journal_lines, public.invoice_lines, public.invoices, public.voucher_lines, public.vouchers,
           public.opening_balances, public.partners, public.company_settings, public.accounts;

  insert into public.accounts         select * from jsonb_populate_recordset(null::public.accounts, d->'accounts');
  insert into public.company_settings select * from jsonb_populate_recordset(null::public.company_settings, d->'company_settings');
  insert into public.partners         select * from jsonb_populate_recordset(null::public.partners, d->'partners');
  insert into public.opening_balances select * from jsonb_populate_recordset(null::public.opening_balances, d->'opening_balances');
  insert into public.vouchers         select * from jsonb_populate_recordset(null::public.vouchers, d->'vouchers');
  insert into public.voucher_lines    select * from jsonb_populate_recordset(null::public.voucher_lines, d->'voucher_lines');
  insert into public.invoices         select * from jsonb_populate_recordset(null::public.invoices, d->'invoices');
  insert into public.invoice_lines    select * from jsonb_populate_recordset(null::public.invoice_lines, d->'invoice_lines');
  insert into public.journal_lines    select * from jsonb_populate_recordset(null::public.journal_lines, d->'journal_lines');
  insert into public.allocations      select * from jsonb_populate_recordset(null::public.allocations, d->'allocations');
  insert into public.audit_logs       select * from jsonb_populate_recordset(null::public.audit_logs, d->'audit_logs')
    on conflict (id) do nothing;

  -- Kiểm tra lại toàn bộ trước khi chấp nhận
  for r in select id from public.vouchers loop perform app.check_balanced(r.id, null); end loop;
  for r in select id from public.invoices loop perform app.check_balanced(null, r.id); end loop;
  for r in select distinct coalesce(source_voucher_id, source_opening_id) as id from public.allocations loop
    perform app.check_allocations(r.id);
  end loop;

  perform set_config('app.restoring', '', true);
  select jsonb_build_object('vouchers', (select count(*) from public.vouchers), 'invoices', (select count(*) from public.invoices),
                            'partners', (select count(*) from public.partners)) into v_sau;
  perform app.log('backup', '', 'Phục hồi từ file sao lưu ngày ' || coalesce(to_char((p->>'exported_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'), '?'),
                  'restore', v_truoc, v_sau);
  return v_sau;
end $$;

-- ---------------------------------------------------------------------
-- RLS cho mọi bảng.
-- Chứng từ, bút toán, đối trừ, số dư đầu kỳ, nhật ký: chỉ ĐỌC trực tiếp, mọi thao tác ghi phải qua hàm.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['app_members','accounts','company_settings','partners','opening_balances','vouchers','voucher_lines',
                           'invoices','invoice_lines','journal_lines','allocations','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "doc" on public.%I for select to authenticated using ((select app.is_member()))', t);
  end loop;

  foreach t in array array['accounts','partners'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "them" on public.%I for insert to authenticated with check ((select app.is_member()))', t);
    execute format('create policy "sua" on public.%I for update to authenticated using ((select app.is_member())) with check ((select app.is_member()))', t);
    execute format('create policy "xoa" on public.%I for delete to authenticated using ((select app.is_member()))', t);
  end loop;
end $$;

grant update on public.company_settings to authenticated;
create policy "sua" on public.company_settings for update to authenticated
  using ((select app.is_member())) with check ((select app.is_member()));

-- ---------------------------------------------------------------------
-- Quyền gọi hàm: chỉ người đã đăng nhập, và chỉ các hàm ở "public"
-- ---------------------------------------------------------------------
revoke all on schema app from public;
revoke all on all functions in schema app from public;
revoke all on all tables in schema app from public;
grant usage on schema app to authenticated;
grant execute on function app.is_member() to authenticated;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as ten from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in (
              'claim_membership','next_doc_no','next_partner_code','save_voucher','delete_voucher','save_invoice','delete_invoice',
              'apply_advances','remove_allocation','save_opening_balances','get_voucher','get_invoice','cash_book','invoice_list',
              'find_duplicate_invoice','recent_vat','open_items','debt_summary','debt_detail','partner_list','dashboard','search_all',
              'check_books','export_backup','import_backup')
  loop
    execute format('revoke all on function %s from public, anon', f.ten);
    execute format('grant execute on function %s to authenticated', f.ten);
  end loop;
end $$;
