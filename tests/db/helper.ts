import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

let anhChup: Promise<PGlite> | undefined

/** Database mẫu: chạy đúng các file migration thật, mỗi file test chỉ dựng một lần. */
async function dungMau() {
  const pg = new PGlite()
  await pg.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
                 grant usage on schema public to anon, authenticated, service_role;`)
  const dir = join(process.cwd(), 'supabase/migrations')
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await pg.exec(readFileSync(join(dir, f), 'utf8'))
  await pg.exec(`update public.company_settings set start_date = '2026-01-01'`)
  return pg
}

/** Mỗi test nhận một bản sao riêng của database mẫu nên không ảnh hưởng lẫn nhau. */
export async function taoDb(opts: { member?: boolean } = {}) {
  anhChup ??= dungMau()
  const db = new Db((await (await anhChup).clone()) as PGlite)
  await db.dangNhap(USER)
  if (opts.member !== false) await db.rpc('claim_membership')
  return db
}

export const USER = '00000000-0000-0000-0000-000000000001'
export const KE_LA = '00000000-0000-0000-0000-000000000002'

export class Db {
  constructor(public pg: PGlite) {}

  async dangNhap(id: string | null) {
    await this.pg.exec('reset role')
    const claims = id ? JSON.stringify({ sub: id, email: 'ketoan@example.com', role: 'authenticated' }) : ''
    await this.pg.query(`select set_config('request.jwt.claims', $1, false)`, [claims])
    await this.pg.exec(`set role ${id ? 'authenticated' : 'anon'}`)
  }

  /** Gọi hàm giống hệt cách web gọi qua API. */
  async rpc<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const keys = Object.keys(args)
    const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as kq`
    const r = await this.pg.query<{ kq: T }>(sql, keys.map((k) => args[k]))
    return r.rows[0].kq
  }

  /** Chạy câu lệnh bằng quyền quản trị, bỏ qua RLS. */
  async admin<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    await this.pg.exec('reset role')
    try { return (await this.pg.query<T>(sql, params)).rows } finally { await this.pg.exec('set role authenticated') }
  }

  async doiTuong(code: string, name: string, loai: 'kh' | 'ncc', mst = '') {
    const r = await this.pg.query<{ id: string }>(
      `insert into partners (code, name, is_customer, is_supplier, tax_code) values ($1,$2,$3,$4,$5) returning id`,
      [code, name, loai === 'kh', loai === 'ncc', mst])
    return r.rows[0].id
  }

  async hoaDon(kind: 'sale' | 'purchase', partner: string | null, ngay: string, dong: Dong[], them: Record<string, unknown> = {}) {
    const [tk, thue] = kind === 'sale' ? ['5111', '33311'] : ['156', '1331']
    return this.rpc('save_invoice', { p: {
      kind, auto_no: true, posting_date: ngay, invoice_date: ngay, partner_id: partner, payment_method: 'credit',
      payment_account: kind === 'sale' ? '131' : '331', due_date: null,
      lines: dong.map(([sl, gia, vat]) => ({
        item_name: 'Hàng', unit: 'cái', quantity: sl, unit_price: gia, amount: sl * gia, vat_exempt: vat === null, vat_rate: vat,
        vat_amount: vat === null ? 0 : Math.round(sl * gia * vat / 100), account_code: tk, vat_account: thue })),
      ...them } })
  }

  async phieu(doc_type: 'PT' | 'PC' | 'NTTK' | 'UNC', reason: string, ngay: string, no: string, co: string, tien: number, them: Record<string, unknown> = {}) {
    return this.rpc('save_voucher', { p: {
      doc_type, reason, auto_no: true, posting_date: ngay, doc_date: ngay, description: reason,
      lines: [{ description: '', debit_account: no, credit_account: co, amount: tien }], ...them } })
  }

  async quy(ngay = '2026-12-31') { return Number((await this.rpc('cash_book', { p_channel: 'cash', p_from: '2026-01-01', p_to: ngay })).closing) }
  async nganHang(ngay = '2026-12-31') { return Number((await this.rpc('cash_book', { p_channel: 'bank', p_from: '2026-01-01', p_to: ngay })).closing) }
  async congNo(side: 'receivable' | 'payable', partner: string, tu = '2026-01-01', den = '2026-12-31') {
    const ds = await this.rpc<any[]>('debt_summary', { p_side: side, p_from: tu, p_to: den })
    return ds.find((x) => x.partner_id === partner)
  }
}
export type Dong = [soLuong: number, donGia: number, vat: number | null]
