import { beforeAll, describe, expect, it } from 'vitest'
import { Db, taoDb } from './helper'

// Kịch bản bắt buộc trong mục 7 của yêu cầu. Các bước chạy nối tiếp nhau.
describe('Kịch bản nghiệm thu', () => {
  let db: Db, A: string, B: string, hdA: any, hdB: any, thuA: any

  beforeAll(async () => {
    db = await taoDb()
    await db.rpc('save_opening_balances', { p: [
      { account_code: '1111', debit: 50_000_000, credit: 0 },
      { account_code: '1121', debit: 20_000_000, credit: 0 }] })
    A = await db.doiTuong('KH00001', 'Khách A', 'kh')
    B = await db.doiTuong('NCC00001', 'Nhà cung cấp B', 'ncc')
  })

  it('Đầu kỳ: quỹ 50.000.000, ngân hàng 20.000.000', async () => {
    expect(await db.quy()).toBe(50_000_000)
    expect(await db.nganHang()).toBe(20_000_000)
  })
  it('1. Bán cho A 10 x 1.000.000, thuế 10%, chưa thu -> A nợ 11.000.000', async () => {
    hdA = await db.hoaDon('sale', A, '2026-03-01', [[10, 1_000_000, 10]])
    expect(hdA.doc_no).toBe('BH00001')
    expect((await db.congNo('receivable', A)).closing).toBe(11_000_000)
  })
  it('2. Mua của B 5 x 800.000, thuế 10%, chưa trả -> nợ B 4.400.000', async () => {
    hdB = await db.hoaDon('purchase', B, '2026-03-02', [[5, 800_000, 10]])
    expect((await db.congNo('payable', B)).closing).toBe(4_400_000)
  })
  it('3. Thu A 6.000.000 tiền mặt -> A còn 5.000.000, quỹ 56.000.000', async () => {
    thuA = await db.phieu('PT', 'collect_invoice', '2026-03-03', '1111', '131', 6_000_000,
      { partner_id: A, allocations: [{ target_type: 'invoice', target_id: hdA.id, amount: 6_000_000 }] })
    expect((await db.congNo('receivable', A)).closing).toBe(5_000_000)
    expect(await db.quy()).toBe(56_000_000)
    expect((await db.rpc('get_invoice', { p_id: hdA.id })).paid).toBe(6_000_000)
  })
  it('4. Chuyển khoản trả B 4.400.000 -> nợ B bằng 0, ngân hàng 15.600.000', async () => {
    await db.phieu('UNC', 'pay_invoice', '2026-03-04', '331', '1121', 4_400_000,
      { partner_id: B, allocations: [{ target_type: 'invoice', target_id: hdB.id, amount: 4_400_000 }] })
    expect((await db.congNo('payable', B)).closing).toBe(0)
    expect(await db.nganHang()).toBe(15_600_000)
  })
  it('5. Rút 5.000.000 về quỹ -> quỹ 61.000.000, ngân hàng 10.600.000, một chứng từ hiện ở cả hai sổ', async () => {
    const r = await db.phieu('PT', 'withdraw', '2026-03-05', '1111', '1121', 5_000_000)
    expect(await db.quy()).toBe(61_000_000)
    expect(await db.nganHang()).toBe(10_600_000)
    for (const [kenh, cot] of [['cash', 'amount_in'], ['bank', 'amount_out']] as const) {
      const so = await db.rpc('cash_book', { p_channel: kenh, p_from: '2026-01-01', p_to: '2026-12-31' })
      const dong = so.rows.filter((x: any) => x.id === r.id)
      expect(dong).toHaveLength(1)
      expect(dong[0][cot]).toBe(5_000_000)
    }
    expect((await db.admin(`select count(*)::int as n from vouchers where reason = 'withdraw'`))[0].n).toBe(1)
  })
  it('Tổng phát sinh Nợ = Có = 30.800.000', async () => {
    const k = await db.rpc('check_books')
    expect(k.total_debit).toBe(30_800_000)
    expect(k.total_credit).toBe(30_800_000)
    expect(k.unbalanced).toBe(0)
    expect(k.debt_mismatch).toBe(0)
  })
  it('6. Xóa phiếu thu ở bước 3 -> A nợ lại 11.000.000, quỹ 55.000.000', async () => {
    await db.rpc('delete_voucher', { p_id: thuA.id })
    expect((await db.congNo('receivable', A)).closing).toBe(11_000_000)
    expect(await db.quy()).toBe(55_000_000)
    expect((await db.rpc('get_invoice', { p_id: hdA.id })).paid).toBe(0)
  })
})
