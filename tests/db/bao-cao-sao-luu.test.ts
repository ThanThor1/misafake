import { beforeEach, describe, expect, it } from 'vitest'
import { Db, taoDb } from './helper'

let db: Db, A: string, B: string
beforeEach(async () => {
  db = await taoDb()
  A = await db.doiTuong('KH00001', 'Khách A', 'kh')
  B = await db.doiTuong('NCC00001', 'Nhà cung cấp B', 'ncc', '0101234567')
})
const D = '2026-03-10'
const hd = (id: string, amount: number) => ({ allocations: [{ target_type: 'invoice', target_id: id, amount }] })

describe('Báo cáo', () => {
  it('phân tuổi nợ tại ngày cuối kỳ', async () => {
    const h = async (due: string, tien: number) => db.hoaDon('sale', A, '2026-01-05', [[1, tien, null]], { due_date: due })
    await h('2026-06-30', 1); await h('2026-06-29', 20); await h('2026-05-31', 300); await h('2026-05-30', 4000); await h('2026-05-01', 50_000); await h('2026-04-01', 600_000); await h('2026-03-31', 7_000_000)
    const c = await db.congNo('receivable', A, '2026-01-01', '2026-06-30')
    expect(c).toMatchObject({ not_due: 1, d1_30: 320, d31_60: 54_000, d61_90: 600_000, d90: 7_000_000, overdue: 7_654_320, closing: 7_654_321 })
  })
  it('thu tiền sau ngày xem không làm đổi số còn nợ của kỳ trước', async () => {
    const h = await db.hoaDon('sale', A, '2026-01-05', [[1, 1_000_000, null]], { due_date: '2026-01-31' })
    await db.phieu('PT', 'collect_invoice', '2026-04-05', '1111', '131', 1_000_000, { partner_id: A, ...hd(h.id, 1_000_000) })
    expect(await db.congNo('receivable', A, '2026-01-01', '2026-03-31')).toMatchObject({ closing: 1_000_000, outstanding: 1_000_000 })
    expect(await db.congNo('receivable', A, '2026-04-01', '2026-04-30')).toMatchObject({ opening: 1_000_000, paid: 1_000_000, closing: 0, outstanding: 0 })
  })
  it('tổng quan: chuyển quỹ và ngân hàng không tính là thu chi', async () => {
    await db.phieu('PT', 'other_in', D, '1111', '711', 900)
    await db.phieu('PC', 'deposit', D, '1121', '1111', 400)
    const t = await db.rpc('dashboard', { p_year: 2026 })
    expect(t).toMatchObject({ cash: 500, bank: 400 })
    expect(t.monthly[2]).toEqual({ month: 3, in: 900, out: 0 })
  })
  it('tìm kiếm không dấu', async () => {
    await db.doiTuong('KH00009', 'Công ty Đường Quảng Ngãi', 'kh')
    expect((await db.rpc('search_all', { p_q: 'duong quang' }))[0].title).toBe('Công ty Đường Quảng Ngãi')
    expect((await db.admin(`select app.bo_dau('ĂẰẮẲẴẶÂẦẤẨẪẬÊỀẾỂỄỆÔỒỐỔỖỘƠỜỚỞỠỢƯỪỨỬỮỰÝỲỶỸỴĐỊỤ') as x`))[0].x).toBe('aaaaaaaaaaaaeeeeeeoooooooooooouuuuuuyyyyydiu')
  })
  it('sổ chi tiết một đối tượng', async () => {
    const h = await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await db.phieu('PT', 'collect_invoice', '2026-03-12', '1111', '131', 100_000, { partner_id: A, ...hd(h.id, 100_000) })
    const c = await db.rpc('debt_detail', { p_side: 'receivable', p_partner: A, p_from: '2026-03-11', p_to: '2026-03-31' })
    expect(c.opening).toBe(1_100_000)
    expect(c.ledger).toHaveLength(1)
    expect(c.ledger[0].balance).toBe(1_000_000)
    expect(c.payments[0].allocations[0].doc_no).toBe('BH00001')
  })
})

describe('Sao lưu và phục hồi', () => {
  it('phục hồi trả lại đúng dữ liệu cũ', async () => {
    const h = await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await db.phieu('PT', 'collect_invoice', D, '1111', '131', 600_000, { partner_id: A, ...hd(h.id, 600_000) })
    const file = await db.rpc('export_backup')
    await db.phieu('PC', 'expense', D, '6422', '1111', 50_000)
    await db.pg.query('delete from partners where id = $1', [B])
    await db.rpc('import_backup', { p: file })
    const lai = await db.rpc('export_backup')
    for (const t of Object.keys(file.data).filter((x) => x !== 'audit_logs')) expect(lai.data[t], t).toEqual(file.data[t])
    expect(await db.quy()).toBe(600_000)
    const log = (await db.pg.query<any>(`select action from audit_logs order by at desc limit 1`)).rows
    expect(log[0].action).toBe('restore')
  })
  it('file hỏng thì giữ nguyên dữ liệu đang có', async () => {
    await db.phieu('PT', 'other_in', D, '1111', '711', 1000)
    const file = await db.rpc('export_backup')
    file.data.journal_lines[0].debit = 5
    await expect(db.rpc('import_backup', { p: file })).rejects.toThrow()
    await expect(db.rpc('import_backup', { p: { hello: 1 } })).rejects.toThrow(/không phải file sao lưu/)
    expect(await db.quy()).toBe(1000)
  })
})
