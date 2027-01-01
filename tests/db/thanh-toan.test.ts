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

describe('Thu, trả theo hóa đơn', () => {
  it('không cho thu quá số còn nợ, phần dư ghi thành ứng trước', async () => {
    const h = await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await expect(db.phieu('PT', 'collect_invoice', D, '1111', '131', 1_500_000, { partner_id: A, ...hd(h.id, 1_500_000) }))
      .rejects.toThrow(/vượt quá số còn nợ 1.100.000/)
    const r = await db.phieu('PT', 'collect_invoice', D, '1111', '131', 1_500_000, { partner_id: A, ...hd(h.id, 1_100_000) })
    expect(r.advance).toBe(400_000)
    const c = await db.congNo('receivable', A)
    expect(c).toMatchObject({ outstanding: 0, advance: 400_000, closing: -400_000 })
  })
  it('thu lỗi thì không để lại chứng từ dở dang', async () => {
    const h = await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await expect(db.phieu('PT', 'collect_invoice', D, '1111', '131', 9_000_000, { partner_id: A, ...hd(h.id, 9_000_000) })).rejects.toThrow()
    expect((await db.admin('select count(*)::int n from vouchers'))[0].n).toBe(0)
    expect((await db.admin('select count(*)::int n from journal_lines where voucher_id is not null'))[0].n).toBe(0)
  })
  it('trả một phần nhiều lần, sửa phiếu thì tính lại đúng', async () => {
    const h = await db.hoaDon('purchase', B, D, [[1, 10_000_000, 8]])
    const p1 = await db.phieu('PC', 'pay_invoice', D, '331', '1111', 3_000_000, { partner_id: B, ...hd(h.id, 3_000_000) })
    await db.phieu('UNC', 'pay_invoice', D, '331', '1121', 4_000_000, { partner_id: B, ...hd(h.id, 4_000_000) })
    let o = await db.rpc('open_items', { p_side: 'payable', p_partner: B })
    expect(o.items[0]).toMatchObject({ total: 10_800_000, paid: 7_000_000, remaining: 3_800_000 })
    o = await db.rpc('open_items', { p_side: 'payable', p_partner: B, p_voucher: p1.id })
    expect(o.items[0]).toMatchObject({ remaining: 6_800_000, current: 3_000_000 })
    await db.phieu('PC', 'pay_invoice', D, '331', '1111', 6_800_000, { id: p1.id, doc_no: p1.doc_no, partner_id: B, ...hd(h.id, 6_800_000) })
    expect((await db.congNo('payable', B)).closing).toBe(0)
  })
  it('không gắn được hóa đơn của khách khác', async () => {
    const C = await db.doiTuong('KH00002', 'Khách C', 'kh')
    const h = await db.hoaDon('sale', C, D, [[1, 1_000_000, 10]])
    await expect(db.phieu('PT', 'collect_invoice', D, '1111', '131', 100_000, { partner_id: A, ...hd(h.id, 100_000) })).rejects.toThrow(/không thuộc đối tượng/)
  })
})

describe('Tiền ứng trước', () => {
  it('khách ứng trước, trừ ngay khi lập hóa đơn sau', async () => {
    const u = await db.phieu('NTTK', 'customer_advance', '2026-03-01', '1121', '131', 2_000_000, { partner_id: A })
    expect((await db.congNo('receivable', A)).closing).toBe(-2_000_000)
    const h = await db.hoaDon('sale', A, D, [[1, 5_000_000, 10]], { advance_amount: 2_000_000 })
    const c = await db.congNo('receivable', A)
    expect(c).toMatchObject({ closing: 3_500_000, outstanding: 3_500_000, advance: 0 })
    // không cho giảm tiền phiếu ứng xuống dưới số đã đối trừ
    await expect(db.phieu('NTTK', 'customer_advance', '2026-03-01', '1121', '131', 500_000, { id: u.id, doc_no: u.doc_no, partner_id: A }))
      .rejects.toThrow(/đã đối trừ 2.000.000/)
    // xóa phiếu ứng thì hóa đơn mở lại đủ nợ
    await db.rpc('delete_voucher', { p_id: u.id })
    expect((await db.rpc('get_invoice', { p_id: h.id })).paid).toBe(0)
  })
  it('đối trừ ở màn công nợ và bỏ đối trừ', async () => {
    await db.phieu('UNC', 'supplier_advance', '2026-03-01', '331', '1121', 1_000_000, { partner_id: B })
    await db.phieu('PC', 'supplier_advance', '2026-03-02', '331', '1111', 1_000_000, { partner_id: B })
    const h = await db.hoaDon('purchase', B, D, [[1, 3_000_000, null]])
    await expect(db.rpc('apply_advances', { p: { side: 'payable', partner_id: B, targets: [{ target_type: 'invoice', target_id: h.id, amount: 2_500_000 }] } }))
      .rejects.toThrow(/không đủ/)
    await db.rpc('apply_advances', { p: { side: 'payable', partner_id: B, targets: [{ target_type: 'invoice', target_id: h.id, amount: 1_500_000 }] } })
    const inv = await db.rpc('get_invoice', { p_id: h.id })
    expect(inv.payments.map((x: any) => x.amount)).toEqual([1_000_000, 500_000])
    await db.rpc('remove_allocation', { p_id: inv.payments[1].id })
    expect(await db.congNo('payable', B)).toMatchObject({ outstanding: 2_000_000, advance: 1_000_000, closing: 1_000_000 })
    expect((await db.rpc('check_books')).debt_mismatch).toBe(0)
  })
  it('hoàn tiền ứng cho khách: công nợ vẫn khớp chi tiết', async () => {
    await db.phieu('PT', 'customer_advance', '2026-03-01', '1111', '131', 2_000_000, { partner_id: A })
    const hoan = await db.phieu('PC', 'other_out', '2026-03-05', '131', '1111', 500_000, { partner_id: A })
    expect((await db.rpc('check_books')).debt_mismatch).toBe(0)
    await db.rpc('apply_advances', { p: { side: 'receivable', partner_id: A, targets: [{ target_type: 'voucher', target_id: hoan.id, amount: 500_000 }] } })
    expect(await db.congNo('receivable', A)).toMatchObject({ outstanding: 0, advance: 1_500_000, closing: -1_500_000 })
  })
  it('nợ đầu kỳ thu được như một hóa đơn, ứng trước đầu kỳ đối trừ được', async () => {
    await db.rpc('save_opening_balances', { p: [
      { account_code: '131', partner_id: A, debit: 3_000_000, credit: 0, due_date: '2026-01-31' },
      { account_code: '331', partner_id: B, debit: 700_000, credit: 0 }] })
    const o = await db.rpc('open_items', { p_side: 'receivable', p_partner: A })
    expect(o.items[0]).toMatchObject({ item_type: 'opening', remaining: 3_000_000 })
    await db.phieu('PT', 'collect_invoice', D, '1111', '131', 1_000_000,
      { partner_id: A, allocations: [{ target_type: 'opening', target_id: o.items[0].item_id, amount: 1_000_000 }] })
    expect(await db.congNo('receivable', A)).toMatchObject({ opening: 3_000_000, paid: 1_000_000, closing: 2_000_000 })
    await db.hoaDon('purchase', B, D, [[1, 1_000_000, null]], { advance_amount: 700_000 })
    expect(await db.congNo('payable', B)).toMatchObject({ opening: -700_000, increase: 1_000_000, closing: 300_000, advance: 0 })
    await expect(db.rpc('save_opening_balances', { p: [{ account_code: '131', partner_id: A, debit: 500_000, credit: 0 }] })).rejects.toThrow(/đã được thanh toán/)
  })
})
