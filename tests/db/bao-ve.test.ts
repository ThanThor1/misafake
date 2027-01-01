import { beforeEach, describe, expect, it } from 'vitest'
import { Db, KE_LA, taoDb, USER } from './helper'

let db: Db, A: string, B: string
beforeEach(async () => {
  db = await taoDb()
  A = await db.doiTuong('KH00001', 'Khách A', 'kh')
  B = await db.doiTuong('NCC00001', 'Nhà cung cấp B', 'ncc', '0101234567')
})
const D = '2026-03-10'

describe('Bảo vệ dữ liệu', () => {
  it('chặn chứng từ trước ngày khóa sổ: thêm, sửa, xóa', async () => {
    const p = await db.phieu('PT', 'other_in', '2026-03-31', '1111', '711', 1000)
    const sau = await db.phieu('PT', 'other_in', '2026-04-02', '1111', '711', 1000)
    await db.pg.query(`update company_settings set lock_date = '2026-03-31' where id = 1`)
    await expect(db.phieu('PT', 'other_in', '2026-03-15', '1111', '711', 1000)).rejects.toThrow(/đã khóa đến hết ngày 31\/03\/2026/)
    await expect(db.phieu('PT', 'other_in', '2026-04-15', '1111', '711', 1000, { id: p.id, doc_no: p.doc_no })).rejects.toThrow(/Không thể sửa/)
    await expect(db.phieu('PT', 'other_in', '2026-03-15', '1111', '711', 1000, { id: sau.id, doc_no: sau.doc_no })).rejects.toThrow(/đã khóa/)
    await expect(db.rpc('delete_voucher', { p_id: p.id })).rejects.toThrow(/Không thể xóa/)
    await expect(db.rpc('save_opening_balances', { p: [{ account_code: '1111', debit: 1, credit: 0 }] })).rejects.toThrow(/đã khóa/)
    await db.rpc('delete_voucher', { p_id: sau.id })
  })
  it('chặn chứng từ trước ngày bắt đầu ghi sổ', async () => {
    await expect(db.phieu('PT', 'other_in', '2025-12-31', '1111', '711', 1000)).rejects.toThrow(/sớm hơn ngày bắt đầu/)
  })
  it('không xóa đối tượng, tài khoản đã phát sinh', async () => {
    await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await expect(db.pg.query('delete from partners where id = $1', [A])).rejects.toThrow(/đã có chứng từ/)
    await expect(db.pg.query(`delete from accounts where code = '5111'`)).rejects.toThrow(/đã có phát sinh/)
    await db.pg.query('delete from partners where id = $1', [B])
  })
  it('database tự chặn bút toán lệch Nợ Có và chứng từ không có bút toán', async () => {
    const p = await db.phieu('PT', 'other_in', D, '1111', '711', 1000)
    await expect(db.admin('update journal_lines set debit = 999 where voucher_id = $1 and debit > 0', [p.id])).rejects.toThrow(/lệch/)
    await expect(db.admin('delete from journal_lines where voucher_id = $1', [p.id])).rejects.toThrow(/chưa có bút toán/)
  })
  it('chỉ thành viên mới đọc, ghi được', async () => {
    await db.phieu('PT', 'other_in', D, '1111', '711', 1000)
    await db.dangNhap(KE_LA)
    expect(await db.rpc('claim_membership')).toBe(false)
    expect((await db.pg.query('select * from vouchers')).rows).toHaveLength(0)
    await expect(db.rpc('export_backup')).rejects.toThrow(/chưa được cấp quyền/)
    await expect(db.phieu('PT', 'other_in', D, '1111', '711', 1000)).rejects.toThrow(/chưa được cấp quyền/)
    await db.dangNhap(null)
    await expect(db.pg.query('select * from vouchers')).rejects.toThrow(/permission denied/)
    await expect(db.rpc('partner_list')).rejects.toThrow(/permission denied/)
    await db.dangNhap(USER)
    await expect(db.pg.query('delete from vouchers')).rejects.toThrow(/permission denied/)
    await expect(db.pg.query('update audit_logs set label = null')).rejects.toThrow(/permission denied/)
    await expect(db.pg.query('select app.export_backup()')).rejects.toThrow(/permission denied/)
  })
  it('mọi bảng đều bật RLS', async () => {
    expect(await db.admin(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)).toEqual([])
  })
  it('nhật ký ghi ai, lúc nào, trước và sau', async () => {
    const p = await db.phieu('PT', 'other_in', D, '1111', '711', 1000)
    await db.phieu('PT', 'other_in', D, '1111', '711', 2000, { id: p.id, doc_no: p.doc_no })
    await db.rpc('delete_voucher', { p_id: p.id })
    const log = (await db.pg.query<any>(`select * from audit_logs where entity = 'vouchers' order by at`)).rows
    expect(log.map((x) => x.action)).toEqual(['insert', 'update', 'delete'])
    expect([log[1].before.total, log[1].after.total, log[1].user_email]).toEqual([1000, 2000, 'ketoan@example.com'])
  })
  it('cảnh báo khi quỹ âm nhưng vẫn cho lưu', async () => {
    const r = await db.phieu('PC', 'expense', D, '6422', '1111', 70_000)
    expect(r.warnings[0]).toMatch(/Quỹ tiền mặt bị âm 70.000 đồng vào ngày 10\/03\/2026/)
    const so = await db.rpc('cash_book', { p_channel: 'cash', p_from: '2026-01-01', p_to: '2026-12-31' })
    expect(so.first_negative.balance).toBe(-70_000)
  })
})
